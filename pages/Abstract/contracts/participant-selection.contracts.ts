/** Result used on Confirm/Update User and later wizard steps. */
export type SelectedParticipant = {
  participantMatch: string;
  rowIndex: number;
};

export interface IParticipantSelectionStrategy {
  selectOnChooseParticipantsStep(): Promise<SelectedParticipant>;
}