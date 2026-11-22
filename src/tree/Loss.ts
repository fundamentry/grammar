import { Objection } from './Objection.js';

export class Loss extends Objection {
  override toString(): string {
    return `Would also remove ${this.listed()}`;
  }
}
