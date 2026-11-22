import { Objection } from './Objection.js';

export class Omission extends Objection {
  override toString(): string {
    return `Cannot omit ${this.listed()}`;
  }
}
