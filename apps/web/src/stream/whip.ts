export type WhipStatus = 'idle' | 'starting' | 'publishing' | 'error' | 'stopped';

export interface WhipPublisher {
  start(): Promise<void>;
  stop(): Promise<void>;
  getStatus(): WhipStatus;
}

type Opts = {
  canvas: HTMLCanvasElement;
  url: string;
  fps?: number;
  onStatus: (status: WhipStatus, detail?: string) => void;
};

const ICE_GATHER_TIMEOUT_MS = 5000;

export function createWhipPublisher({ canvas, url, fps = 30, onStatus }: Opts): WhipPublisher {
  let status: WhipStatus = 'idle';
  let pc: RTCPeerConnection | undefined;
  let stream: MediaStream | undefined;
  let resourceUrl: string | undefined;
  let etag: string | undefined;

  const setStatus = (s: WhipStatus, detail?: string) => { status = s; onStatus(s, detail); };

  async function waitForIceGathering(connection: RTCPeerConnection) {
    if (connection.iceGatheringState === 'complete') return;
    await new Promise<void>((resolve) => {
      const timer = window.setTimeout(() => { cleanup(); resolve(); }, ICE_GATHER_TIMEOUT_MS);
      const onChange = () => {
        if (connection.iceGatheringState === 'complete') { cleanup(); resolve(); }
      };
      const cleanup = () => {
        window.clearTimeout(timer);
        connection.removeEventListener('icegatheringstatechange', onChange);
      };
      connection.addEventListener('icegatheringstatechange', onChange);
    });
  }

  return {
    getStatus: () => status,
    async start() {
      if (status === 'starting' || status === 'publishing') return;
      setStatus('starting', url);
      try {
        stream = canvas.captureStream(fps);
        const videoTrack = stream.getVideoTracks()[0];
        if (!videoTrack) throw new Error('canvas.captureStream() returned no video track');
        videoTrack.onended = () => setStatus('error', 'video track ended');

        pc = new RTCPeerConnection({ iceServers: [] });
        pc.addTrack(videoTrack, stream);
        pc.getTransceivers().forEach((t) => {
          if (t.sender.track?.kind === 'video') t.direction = 'sendonly';
        });
        pc.onconnectionstatechange = () => {
          const state = pc?.connectionState;
          if (state === 'connected') setStatus('publishing', url);
          else if (state === 'failed' || state === 'disconnected' || state === 'closed') setStatus('error', `peer connection ${state}`);
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        await waitForIceGathering(pc);
        const sdp = pc.localDescription?.sdp;
        if (!sdp) throw new Error('no local SDP after ICE gathering');

        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/sdp', 'Accept': 'application/sdp' },
          body: sdp,
        });
        if (!res.ok) throw new Error(`WHIP POST ${res.status}: ${(await res.text()).slice(0, 200)}`);

        const location = res.headers.get('location');
        resourceUrl = location ? new URL(location, url).toString() : undefined;
        etag = res.headers.get('etag') ?? undefined;
        setStatus('starting', `posted, waiting for peer connection: ${resourceUrl ?? url}`);
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        setStatus('error', detail);
        await this.stop();
        setStatus('error', detail);
      }
    },
    async stop() {
      try {
        if (resourceUrl) {
          await fetch(resourceUrl, {
            method: 'DELETE',
            headers: etag ? { 'If-Match': etag } : undefined,
          }).catch(() => undefined);
        }
      } finally {
        pc?.close();
        pc = undefined;
        stream?.getTracks().forEach((t) => t.stop());
        stream = undefined;
        resourceUrl = undefined;
        etag = undefined;
        if (status !== 'error') setStatus('stopped');
      }
    },
  };
}
