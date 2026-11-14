/**
 * Party speeds (book p.17 Riding, p.21 Travel), read synchronously from a party actor. Shared by the party
 * sheet (header speeds, Travel box) and the movement budget (party token in Crawl / Travel scenes).
 *
 * - A member moves at their own speeds, replaced field by field by the transport in use they ride ("the rider
 *   uses the Mount's Speed instead of their own"). In use = the active transport, or any Mount (NPC beast).
 * - Auto Speed / Crawl = the slowest member; Travel = the Navigator's ("A Group uses the Navigator's Speed"),
 *   else the slowest member's. A stored party value (> 0) is a manual override.
 * - Travel miles per Shift = Travel Speed x Pace (`CONFIG.VAGABOND.travelPaces`) x Hazardous (`hazardousMult`).
 */
export class PartySpeeds {
  /** Resolve a uuid synchronously (null when missing or unresolvable). */
  static syncActor(uuid) {
    if (!uuid) return null;
    try { return fromUuidSync(uuid) ?? null; } catch { return null; }
  }

  /** The party's transports that still resolve: `{ actor, riders }` in list order. */
  static transportEntries(party) {
    return (party.system.transports ?? [])
      .map((entry) => ({ actor: this.syncActor(entry.uuid), riders: entry.riders ?? [] }))
      .filter((entry) => entry.actor);
  }

  /** `mount|vehicle|vessel|structure`: an NPC beast is a Mount. */
  static transportKind(actor) {
    if (!actor) return null;
    return actor.type === 'npc' ? 'mount' : (actor.system.kind || 'vehicle');
  }

  /** The active transport's uuid ('' when none is active or it no longer resolves). */
  static activeTransportUuid(party) {
    const uuid = party.system.activeTransport;
    return uuid && this.transportEntries(party).some((entry) => entry.actor.uuid === uuid) ? uuid : '';
  }

  /** In use = the active transport, or a Mount (each one carries whoever rides it). The rest are parked. */
  static inUse(party, entry) {
    return entry.actor.uuid === this.activeTransportUuid(party) || this.transportKind(entry.actor) === 'mount';
  }

  /** The transport in use a member rides (null when on foot). */
  static rideOf(party, uuid) {
    return this.transportEntries(party).find((entry) => entry.riders.includes(uuid) && this.inUse(party, entry))?.actor ?? null;
  }

  /**
   * A transport's own speeds, null where it has none (a pulled Cart / Wagon has none at all,
   * a vessel only a Travel Speed). NPC beasts: Speed, Crawl = 3 × Speed, Travel = Speed ÷ 5 (book).
   * @returns {{speed: number|null, crawl: number|null, travel: number|null}}
   */
  static transportSpeeds(transport) {
    const sys = transport.system;
    const positive = (v) => (Number(v) > 0 ? Number(v) : null);
    if (transport.type === 'npc') {
      const speed = positive(sys.speed);
      return { speed, crawl: speed && speed * 3, travel: speed && Math.floor(speed / 5) };
    }
    return { speed: positive(sys.speed), crawl: positive(sys.crawl), travel: positive(sys.travel) };
  }

  /**
   * A member's speeds as the party moves: their own, replaced field by field by the speeds of the transport
   * they ride. Characters: derived Speed / Crawl / Travel; NPCs: Speed (0 = stationary, ignored) and
   * Travel = Speed ÷ 5.
   * @returns {{speed: number|null, crawl: number|null, travel: number|null, ride: Actor|null}}
   */
  static effectiveSpeeds(party, actor) {
    const finite = (v) => (Number.isFinite(Number(v)) ? Number(v) : null);
    const own = actor.type === 'character'
      ? { speed: finite(actor.system.speed?.base), crawl: finite(actor.system.speed?.crawl), travel: finite(actor.system.speed?.travel) }
      : { speed: Number(actor.system.speed) > 0 ? Number(actor.system.speed) : null, crawl: null, travel: this.memberTravel(actor) };
    const ride = this.rideOf(party, actor.uuid);
    if (!ride) return { ...own, ride: null };
    const carried = this.transportSpeeds(ride);
    return {
      speed: carried.speed ?? own.speed,
      crawl: carried.crawl ?? own.crawl,
      travel: carried.travel ?? own.travel,
      ride,
    };
  }

  /**
   * Automatic party speeds: Speed and Crawl = the slowest member as the party moves (riders at their
   * transport's speed); Travel = the Navigator's, or the slowest member's when none is picked.
   * @returns {{speed: number, crawl: number, travel: number}}
   */
  static autoSpeeds(party) {
    const slowest = { speed: null, crawl: null, travel: null };
    for (const uuid of party.system.members ?? []) {
      const member = this.syncActor(uuid);
      if (member?.type !== 'character' && member?.type !== 'npc') continue;
      const speeds = this.effectiveSpeeds(party, member);
      for (const field of Object.keys(slowest)) {
        const value = speeds[field];
        if (value !== null && (slowest[field] === null || value < slowest[field])) slowest[field] = value;
      }
    }
    const navigator = this.navigatorActor(party);
    const navigatorTravel = navigator ? this.effectiveSpeeds(party, navigator).travel : null;
    return {
      speed: slowest.speed ?? 0,
      crawl: slowest.crawl ?? 0,
      travel: navigatorTravel ?? slowest.travel ?? 0,
    };
  }

  /** Speeds the party moves at: a stored value (> 0) is a manual override, else the automatic one. */
  static speeds(party) {
    const auto = this.autoSpeeds(party);
    const out = {};
    for (const field of ['speed', 'crawl', 'travel']) {
      const manual = Number(party.system[field]) || 0;
      out[field] = manual > 0 ? manual : auto[field];
    }
    return out;
  }

  /** Pace x Hazardous multiplier on the miles travelled per Shift. */
  static travelMult(party) {
    const paces = CONFIG.VAGABOND.travelPaces;
    const pace = paces[party.system.pace] ? party.system.pace : 'normal';
    return paces[pace].mult * (party.system.hazardous ? CONFIG.VAGABOND.hazardousMult : 1);
  }

  /** Miles the party Travels per Shift (Travel Speed x Pace x Hazardous). */
  static travelMiles(party) {
    return Math.round(this.speeds(party).travel * this.travelMult(party) * 100) / 100;
  }

  /** The party's Navigator, while that uuid is still a member; null otherwise. */
  static navigatorActor(party) {
    const uuid = party.system.navigator;
    if (!uuid || !(party.system.members ?? []).includes(uuid)) return null;
    return this.syncActor(uuid);
  }

  /** A member's own Travel Speed in miles per Shift: a Character's derived value, an NPC's Speed ÷ 5 (book). */
  static memberTravel(actor) {
    if (actor.type === 'character') {
      const travel = Number(actor.system.speed?.travel);
      return Number.isFinite(travel) ? travel : null;
    }
    const speed = Number(actor.system.speed);
    return speed > 0 ? Math.floor(speed / 5) : null;
  }
}
