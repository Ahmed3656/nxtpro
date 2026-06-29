declare module 'socket.io-client/dist/socket.io.js' {
  import type { ManagerOptions, Socket, SocketOptions } from 'socket.io-client';

  type SocketIoLookup = {
    (uri: string, opts?: Partial<ManagerOptions & SocketOptions>): Socket;
    connect: SocketIoLookup;
    io: SocketIoLookup;
  };

  const io: SocketIoLookup;
  export default io;
  export { io };
}
