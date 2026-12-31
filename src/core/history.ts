export class History<T> {
  private past: T[] = []
  private future: T[] = []
  get canUndo() {
    return this.past.length > 0
  }
  get canRedo() {
    return this.future.length > 0
  }
  push(value: T) {
    this.past = [...this.past.slice(-59), value]
    this.future = []
  }
  undo(current: T) {
    if (!this.canUndo) return current
    this.future.push(current)
    return this.past.pop()!
  }
  redo(current: T) {
    if (!this.canRedo) return current
    this.past.push(current)
    return this.future.pop()!
  }
}
