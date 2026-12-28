import {useRef, useState} from 'react';
import type {Send} from '../Portfolio';

export interface Outgoing {
  ref: string;
  lease: string;
  text: string;
  photo?: string;
  photos?: string[];
  ticket?: string;
  timestamp: string;
  status: 'sending' | 'failed';
}

/** A reply that lands in the same instant as the message feels like a glitch. */
const SHORTEST_REPLY_MS = 700;

/**
 * Messages that are on screen but not finished. They live above the chat screen, so
 * leaving it does not lose one. Each waits its turn, which keeps the order they were sent in.
 */
export function useOutbox(send: Send, action: 'reply' | 'chat' = 'reply') {
  const [items, setItems] = useState<Outgoing[]>([]);
  const line = useRef(Promise.resolve());

  const post = (item: Outgoing) => {
    setItems((all) => [...all.filter((i) => i.ref !== item.ref), item]);
    line.current = line.current.then(async () => {
      const {ref, lease, text, photo, photos, ticket} = item;
      const [saved] = await Promise.all([
        send(action, {ref, lease, text, photo, photos, ticket}),
        new Promise((resolve) => setTimeout(resolve, SHORTEST_REPLY_MS)),
      ]);
      setItems((all) =>
        saved
          ? all.filter((i) => i.ref !== ref)
          : all.map((i) => (i.ref === ref ? {...i, status: 'failed'} : i)),
      );
    });
  };

  return {
    items,
    send: (message: Pick<Outgoing, 'lease' | 'text' | 'photo' | 'photos' | 'ticket'>) =>
      post({
        ...message,
        ref: crypto.randomUUID(),
        timestamp: new Date().toISOString(),
        status: 'sending',
      }),
    retry: (item: Outgoing) => post({...item, status: 'sending'}),
    discard: (ref: string) => setItems((all) => all.filter((i) => i.ref !== ref)),
  };
}
