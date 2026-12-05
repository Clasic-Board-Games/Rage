// Stand-in for livekit-client in the standalone mockup build: practice tables have no voice.
export class Room { constructor(..._a: any[]) { throw new Error('Voice is not available in the mockup'); } }
export const RoomEvent: Record<string, string> = new Proxy({}, { get: (_t, k) => String(k) });
export const Track = { Source: { Microphone: 'microphone', Camera: 'camera' }, Kind: { Audio: 'audio', Video: 'video' } } as any;
export type Participant = any; export type RemoteParticipant = any; export type RemoteTrack = any;
