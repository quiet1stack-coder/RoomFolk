UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/pnp', 'image/webp']
WHERE id = 'room-photos';
