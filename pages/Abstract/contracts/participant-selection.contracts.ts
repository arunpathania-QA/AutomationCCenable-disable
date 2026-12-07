/** Result used on Confirm/Update User and later wizard steps. */
export type SelectedParticipant = {
  participantMatch: string;
  rowIndex: number;
  /** Name on the row (used on Confirm/Update User when email text is absent). */
  displayName?: string;
};

export interface IParticipantSelectionStrategy {
  /** Prefer this person (email or name) when their row checkbox is enabled; else first available. */
  selectOnChooseParticipantsStep(preferredMatch?: string): Promise<SelectedParticipant>;
}