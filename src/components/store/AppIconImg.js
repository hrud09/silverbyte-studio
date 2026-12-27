'use client';

import React from 'react';

export default function AppIconImg({
  src,
  alt,
  className,
  fallbackSrc,
  loading = 'eager',
  fetchPriority,
  width,
  height,
}) {
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      width={width}
      height={height}
      onError={(e) => {
        e.currentTarget.src = fallbackSrc;
      }}
    />
  );
}
