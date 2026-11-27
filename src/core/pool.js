/**
 * Generic object pool.
 *
 * Creating and destroying meshes during play makes the garbage collector run,
 * which shows up as random frame hitches, especially on phones. A pool creates
 * objects once and reuses them: acquire() hands out a free one, release() returns
 * it. After warm-up, memory stays flat no matter how long the run lasts.
 */
export class Pool {
  /**
   * @param {() => T} create  builds a new object (called only when the pool is empty)
   * @param {(obj: T) => void} [onRelease]  hide/reset an object when it's returned
   * @param {number} [prewarm]  how many objects to build up front
   */
  constructor(create, onRelease = () => {}, prewarm = 0) {
    this.create = create;
    this.onRelease = onRelease;
    this.free = [];
    this.active = [];
    for (let i = 0; i < prewarm; i++) {
      const obj = create();
      onRelease(obj);
      this.free.push(obj);
    }
  }

  acquire() {
    const obj = this.free.pop() ?? this.create();
    this.active.push(obj);
    return obj;
  }

  release(obj) {
    const i = this.active.indexOf(obj);
    if (i === -1) return;
    // Swap-remove: O(1), order of active objects doesn't matter.
    this.active[i] = this.active[this.active.length - 1];
    this.active.pop();
    this.onRelease(obj);
    this.free.push(obj);
  }

  releaseAll() {
    while (this.active.length) this.release(this.active[this.active.length - 1]);
  }

  get size() {
    return this.active.length + this.free.length;
  }
}
