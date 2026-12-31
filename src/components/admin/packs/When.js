'use client';

/** A time in the reader's own time zone. The server and browser can differ, so the mismatch is expected. */
export default function When({ at }) {
  const date = new Date(at);
  return (
    <time dateTime={date.toISOString()} suppressHydrationWarning>
      {date.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
    </time>
  );
}
