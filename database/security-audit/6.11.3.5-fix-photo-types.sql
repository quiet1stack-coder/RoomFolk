-- RoomFolk 6.11.3.5: correct the image/pnp typo so PNG photos can be uploaded
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp']
WHERE id = 'room-photos';
