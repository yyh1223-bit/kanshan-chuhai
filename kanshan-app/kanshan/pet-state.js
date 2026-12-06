/* Dynamic pet state. The UI and assistant events are connected in pet.js. */
(function () {
  'use strict';

  const WANDER_AFTER = 45000;
  const SLEEP_AFTER = 120000;
  const durations = { greeting: 4000, wandering: 3000, playing: 4000 };

  window.KanshanPetState = function (onChange) {
    const tasks = new Set();
    let state;
    let timer = null;
    let deadline;
    let lastActivity = Date.now();
    let wandered = false;
    let gesture = null;
    let enabled = true;

    function schedule(at) {
      if (at !== undefined && timer !== null && deadline <= at) return;
      clearTimeout(timer);
      deadline = at;
      timer = at === undefined ? null : setTimeout(() => {
        timer = null;
        update();
      }, Math.max(0, at - Date.now()));
    }

    function update() {
      const now = Date.now();
      const idleFor = now - lastActivity;
      let next = 'idle';
      let delay;

      if (gesture && gesture.until <= now) gesture = null;
      if (enabled) {
        if (gesture) {
          next = gesture.name;
          delay = gesture.until - now;
        } else if (tasks.size) {
          next = 'working';
        } else if (idleFor >= SLEEP_AFTER) {
          next = 'sleeping';
        } else if (!wandered && idleFor >= WANDER_AFTER) {
          wandered = true;
          gesture = { name: 'wandering', until: now + durations.wandering };
          next = gesture.name;
          delay = durations.wandering;
        } else {
          delay = (wandered ? SLEEP_AFTER : WANDER_AFTER) - idleFor;
        }
      }

      const changed = next !== state;
      if (changed) {
        state = next;
        onChange(next);
      }
      schedule(delay === undefined ? undefined : now + delay);
      return changed;
    }

    function markActivity() {
      lastActivity = Date.now();
      wandered = false;
    }

    update();
    return {
      activity() {
        markActivity();
        if (gesture && gesture.name === 'wandering') gesture = null;
        update();
      },
      play(name) {
        if (name !== 'greeting' && name !== 'playing') return;
        markActivity();
        gesture = { name, until: Date.now() + durations[name] };
        update();
      },
      start(id) {
        if (tasks.has(id)) return;
        tasks.add(id);
        markActivity();
        gesture = null;
        update();
      },
      finish(id) {
        if (!tasks.delete(id)) return false;
        markActivity();
        if (!tasks.size) gesture = null;
        update();
        return true;
      },
      setEnabled(value) {
        if (enabled === value) return false;
        enabled = value;
        gesture = null;
        markActivity();
        return update();
      },
      destroy() {
        schedule();
        tasks.clear();
      }
    };
  };
})();
