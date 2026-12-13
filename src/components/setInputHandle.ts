/** What a set row needs from one of its inputs: a way to move the cursor there. */
export interface SetInputHandle {
  focus: () => void;
}
