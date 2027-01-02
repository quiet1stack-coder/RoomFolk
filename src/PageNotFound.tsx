import { linkTo } from "./lib/router";

export default function PageNotFound() {
  return (
    <section>
      <h2>Page not found</h2>

      <p>
        This link doesn't lead to a page you can open.{" "}
        <a href={linkTo({ page: "home" })}>Go to the community feed</a>
      </p>
    </section>
  );
}
