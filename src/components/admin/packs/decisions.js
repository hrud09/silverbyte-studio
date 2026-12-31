/** Names for the things the Mac is asked to do. */
export const DECISION = {
  approve: 'Approve', request_changes: 'Request changes', prepare: 'Prepare the prompt', import: 'File the art',
  save_sheet: 'Save the plan', remove_sheet: 'Remove from the plan', approve_style: 'Approve the style test',
  new_pack: 'Create the pack', save_doc: 'Save the document', approve_brief: 'Approve the brief', add_reference: 'Add a reference image',
};

export const tag = (rev) => `r${String(rev).padStart(2, '0')}`;
export const macNote = (state, online) =>
  state === 'RUNNING' ? 'This page updates when it finishes.' : online ? 'It usually starts within a minute.' : 'Your Mac is offline. This runs when Studio is open on it again.';
