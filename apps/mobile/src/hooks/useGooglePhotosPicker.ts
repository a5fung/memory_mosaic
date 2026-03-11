/**
 * useGooglePhotosPicker
 *
 * Implements Google Photos Picker via OAuth 2.0 PKCE using expo-auth-session.
 * The Picker API returns short-lived base_urls (~60 min) — we dispatch to the
 * backend immediately after the session resolves.
 *
 * Required env vars (set in .env.local):
 *   EXPO_PUBLIC_GOOGLE_CLIENT_ID  — your iOS OAuth client ID from Google Cloud Console
 *   EXPO_PUBLIC_API_URL           — backend base URL (default: http://localhost:8000)
 */
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState } from 'react';

import { ingestPhotos, clusterMoments } from '../api/backendClient';
import { useMosaicStore } from '../store/mosaicStore';
import type { MediaItem } from '../types';

// Required for expo-auth-session on iOS
WebBrowser.maybeCompleteAuthSession();

const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '';

const DISCOVERY = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
};

// Google Photos Picker API base
const PICKER_API = 'https://photospicker.googleapis.com/v1';

export interface UseGooglePhotosPickerResult {
  pickPhotos: () => Promise<void>;
  isLoading: boolean;
  error: string | null;
}

export function useGooglePhotosPicker(): UseGooglePhotosPickerResult {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setMoments = useMosaicStore((s) => s.setMoments);

  const redirectUri = AuthSession.makeRedirectUri({ scheme: 'memorymosaic' });

  const [request, response, promptAsync] = AuthSession.useAuthRequest(
    {
      clientId: GOOGLE_CLIENT_ID,
      redirectUri,
      scopes: ['https://www.googleapis.com/auth/photospicker.mediaitems.readonly'],
      usePKCE: true,
      responseType: AuthSession.ResponseType.Code,
    },
    DISCOVERY,
  );

  const pickPhotos = useCallback(async () => {
    if (!GOOGLE_CLIENT_ID) {
      setError('EXPO_PUBLIC_GOOGLE_CLIENT_ID is not configured.');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      // 1. Exchange auth code for access token (PKCE)
      const authResult = await promptAsync();
      if (authResult.type !== 'success') {
        setError(authResult.type === 'cancel' ? 'Cancelled by user.' : 'Auth failed.');
        return;
      }

      const { code } = authResult.params;
      const tokenResp = await fetch(DISCOVERY.tokenEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: GOOGLE_CLIENT_ID,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
          code_verifier: request!.codeVerifier!,
        }).toString(),
      });
      const tokenData = await tokenResp.json();
      const accessToken: string = tokenData.access_token;

      // 2. Create a Picker session
      const sessionResp = await fetch(`${PICKER_API}/sessions`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const sessionData = await sessionResp.json();
      const sessionId: string = sessionData.id;
      const pickerUri: string = sessionData.pickerUri;

      // 3. Open the Picker UI in the browser
      await WebBrowser.openBrowserAsync(pickerUri);

      // 4. Poll the session until the user finishes picking
      const mediaItems = await _pollPickerSession(sessionId, accessToken);

      // 5. Immediately dispatch to backend (base_urls expire in ~60 min)
      await ingestPhotos(sessionId, mediaItems);

      // 6. Cluster and update store
      const moments = await clusterMoments(sessionId);
      setMoments(moments);
    } catch (err: any) {
      setError(err?.message ?? 'Unknown error during photo picking.');
    } finally {
      setIsLoading(false);
    }
  }, [promptAsync, request, redirectUri, setMoments]);

  return { pickPhotos, isLoading, error };
}

// ── Helpers ──────────────────────────────────────────────────────────────────

async function _pollPickerSession(
  sessionId: string,
  accessToken: string,
  maxAttempts = 60,
  intervalMs = 2000,
): Promise<MediaItem[]> {
  for (let i = 0; i < maxAttempts; i++) {
    const resp = await fetch(`${PICKER_API}/sessions/${sessionId}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const data = await resp.json();

    if (data.mediaItemsSet) {
      // Session complete — fetch the selected media items
      const itemsResp = await fetch(
        `${PICKER_API}/mediaItems?sessionId=${sessionId}`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      const itemsData = await itemsResp.json();
      return (itemsData.mediaItems ?? []).map((item: any) => ({
        google_id: item.id,
        base_url: item.baseUrl,
        filename: item.filename ?? item.id,
        mime_type: item.mimeType ?? 'image/jpeg',
      }));
    }

    await _sleep(intervalMs);
  }
  throw new Error('Picker session timed out waiting for user selection.');
}

function _sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
