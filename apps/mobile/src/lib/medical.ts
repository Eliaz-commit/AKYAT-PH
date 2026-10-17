// Medical certificates are sensitive personal information (RA 10173). They go to
// the private medical-files bucket at <booking_id>/<participant_id>/<random>.<ext>
// and are never logged. The stored name is random because the original file name
// often contains the hiker's name.

import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';

import { UserFacingError } from './errors';
import { supabase } from './supabase';

const EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};
const MAX_BYTES = 10 * 1024 * 1024; // matches the bucket's file_size_limit

/** Picks a file and submits it as the participant's medical certificate. False if cancelled. */
export async function uploadMedicalCertificate(
  bookingId: string,
  participantId: string,
): Promise<boolean> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: Object.keys(EXTENSIONS),
    copyToCacheDirectory: true,
  });
  if (picked.canceled) return false;

  const asset = picked.assets[0];
  const cached = Platform.OS === 'web' ? null : new File(asset.uri);
  try {
    const mimeType = asset.mimeType ?? '';
    const extension = EXTENSIONS[mimeType];
    if (!extension) throw new UserFacingError('Choose a PDF, JPG, or PNG file.');

    const bytes = asset.file
      ? new Uint8Array(await asset.file.arrayBuffer())
      : await cached!.bytes();
    if (bytes.byteLength > MAX_BYTES) throw new UserFacingError('Choose a file under 10 MB.');

    const name = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const path = `${bookingId}/${participantId}/${name}.${extension}`;
    const body = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

    const { error: uploadError } = await supabase.storage
      .from('medical-files')
      .upload(path, body as ArrayBuffer, { contentType: mimeType, upsert: false });
    if (uploadError)
      throw new UserFacingError("The file didn't upload. Check your connection and try again.");

    const { error } = await supabase.rpc('submit_medical_clearance', {
      p_participant_id: participantId,
      p_file_path: path,
    });
    if (error) throw error;
    return true;
  } finally {
    // Don't leave a copy of the certificate in the app's cache.
    try {
      cached?.delete();
    } catch {}
  }
}
