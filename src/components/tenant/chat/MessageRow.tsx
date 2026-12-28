import React from 'react';
import type {Case} from '../../../../automation/engine';
import {type Entry, PHOTO_ONLY} from './thread';

const textButton = 'min-h-11 px-1 font-semibold text-heading underline underline-offset-4';

interface MessageRowProps {
  entry: Entry;
  isNew: boolean;
  /** Under the newest sent message only. */
  delivered: boolean;
  request?: Case;
  onReplyTo?: (id: string) => void;
  onRetry: () => void;
  onDiscard: () => void;
}

export const MessageRow: React.FC<MessageRowProps> = ({
  entry,
  isNew,
  delivered,
  request,
  onReplyTo,
  onRetry,
  onDiscard,
}) => {
  const {message, outgoing, heading, first, last} = entry;
  const mine = message.role === 'tenant';
  const photos = message.photos ?? (message.photoDataUrl ? [message.photoDataUrl] : []);
  const caption = photos.length && message.text === PHOTO_ONLY ? '' : message.text;

  return (
    <li className={first ? 'mt-3' : 'mt-0.5'}>
      {heading && <p className="py-3 text-center text-meta text-subtext">{heading}</p>}
      <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
        <div
          className={`bubble ${mine ? 'bubble-mine' : 'bubble-theirs'} ${last ? 'bubble-last' : ''} ${
            isNew ? 'bubble-enter' : ''
          }`}
        >
          <span className="sr-only">{mine ? 'You: ' : 'Assistant: '}</span>
          {photos.map((src, i) => (
            <img key={i} src={src} alt={mine ? 'Photo you sent' : 'Photo'} className="bubble-photo" />
          ))}
          {caption && <p className="px-4 py-2 whitespace-pre-line">{caption}</p>}
        </div>

        {outgoing?.status === 'failed' ? (
          <p role="alert" className="flex items-center gap-2 text-meta text-danger">
            Not delivered.
            <button type="button" className={textButton} onClick={onRetry}>
              Try again
            </button>
            <button type="button" className={textButton} onClick={onDiscard}>
              Delete
            </button>
          </p>
        ) : (
          delivered && <p className="mt-1 px-1 text-meta text-subtext">Delivered</p>
        )}

        {request && (
          <p className="flex flex-wrap items-center gap-x-2 px-1 text-meta text-subtext">
            {request.category}, {request.status.toLowerCase()}
            {onReplyTo && !request.closed && (
              <button type="button" className={textButton} onClick={() => onReplyTo(request.id)}>
                Add details
              </button>
            )}
          </p>
        )}
      </div>
    </li>
  );
};

export const TypingRow = () => (
  <li className="mt-3 flex">
    <div role="status" className="bubble bubble-theirs bubble-last bubble-typing">
      <span className="sr-only">Assistant is typing</span>
      <i />
      <i />
      <i />
    </div>
  </li>
);
