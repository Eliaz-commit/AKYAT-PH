import { UserFacingError } from './errors';
import { discardPending, pendingPhotos } from './flora';
import { supabase } from './supabase';

/** A row of account_deletion_blockers(): a paid trip ahead, or an operator they solely own. */
export type DeletionBlocker = { reason: string; label: string; ref: string };

export async function deletionBlockers(): Promise<DeletionBlocker[]> {
  const { data, error } = await supabase.rpc('account_deletion_blockers');
  if (error) throw error;
  return data;
}

/**
 * Deletes the signed-in account. Storage files can't be deleted from SQL, so the plant and
 * post photos go first, through the Storage API; delete_my_account() then erases the data.
 * Photos still waiting on this phone for signal go too, and the session ends here.
 */
export async function deleteAccount(userId: string) {
  await removeFolder('plant-photos', userId, 'plant photos');
  await removeFolder('post-photos', userId, 'post photos');
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  for (const photo of pendingPhotos(userId)) discardPending(photo.id);
  // The account is gone, so there's no server session to end.
  await supabase.auth.signOut({ scope: 'local' });
}

/** Empties <bucket>/<user id>/, a page at a time. */
async function removeFolder(bucketId: string, userId: string, what: string) {
  const bucket = supabase.storage.from(bucketId);
  // Files that refuse to go stop the loop instead of spinning on it.
  for (let page = 0; page < 20; page++) {
    const { data: files, error } = await bucket.list(userId, { limit: 100 });
    if (error) break;
    if (files.length === 0) return;
    const { error: removeError } = await bucket.remove(files.map((f) => `${userId}/${f.name}`));
    if (removeError) break;
  }
  throw new UserFacingError(`Your ${what} couldn't be deleted, so nothing was. Try again.`);
}
