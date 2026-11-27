# Dev Notes

- Install: `npm install`
- Typecheck: `npm run typecheck`
- Web dev: `npm run dev:web`
- Bridge dev: `npm run dev:bridge`

## MediaMTX quick path (default)
1. Run web app and open it.
2. Add web URL as OBS Browser Source.
3. Configure OBS output to MediaMTX (RTMP `rtmp://127.0.0.1:1935/live` + key `stream`, or WHIP `http://127.0.0.1:8889/live/stream/whip`).
4. See `docs/STREAMING.md` for details and optional direct browser WHIP.

## Remote tracking path
- SlimeVR/VMC/OSC apps send UDP/OSC to local bridge adapter (Fase 3).
- Bridge normalizes to `TrackingFrame` and sends via WebSocket to web.
- Web blends remote + camera sources by body-part priority.
