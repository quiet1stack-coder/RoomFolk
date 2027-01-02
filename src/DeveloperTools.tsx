import RoomSecurityTest from "./RoomSecurityTest";
import RoomPhotoUpload from "./RoomPhotoUpload";
import PhotoSecurityTest from "./PhotoSecurityTest";
import PhotoDeleteTest from "./PhotoDeleteTest";
import ProductTagSecurityTest from "./ProductTagSecurityTest";

export default function DeveloperTools() {
  return (
    <section>
      <h2>Developer Tools</h2>

      <p className="rf-muted">
        Development and security testing components.
      </p>

      <RoomSecurityTest />

      <RoomPhotoUpload />

      <PhotoSecurityTest />

      <PhotoDeleteTest />

      <ProductTagSecurityTest />
    </section>
  );
}
