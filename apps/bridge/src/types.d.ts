declare module 'osc' {
  export class UDPPort {
    constructor(options: any);
    on(event: string, cb: (...args: any[]) => void): void;
    open(): void;
    close(): void;
  }
}
