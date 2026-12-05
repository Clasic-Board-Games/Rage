// Stand-in for colyseus.js in the standalone mockup build: there is no game server, so every call fails politely.
const offline = () => Promise.reject(new Error('The online lobby needs the game server. Practice vs bots works right here.'));
export class Client {
  auth = { token: '' };
  constructor(_url: string) {}
  joinOrCreate = offline; create = offline; joinById = offline; reconnect = offline;
}
export type Room = any;
