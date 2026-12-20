export function pageHead(title: string, admin = false) {
  return {
    meta: [
      { title: `${title} · CVSZ Connect` },
      {
        name: "description",
        content: admin
          ? "CVSZ Registrar portal"
          : "CVSZ Connect member services",
      },
    ],
    links: [
      {
        rel: "manifest",
        href: admin ? "/admin.webmanifest" : "/manifest.webmanifest",
      },
    ],
  };
}
