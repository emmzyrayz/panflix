import NextLink from "next/link";
import type { ComponentProps } from "react";

// Many links are visible at once in a rail. Load destination chunks on demand.
export default function Link(props: ComponentProps<typeof NextLink>) {
  return <NextLink {...props} prefetch={false}/>;
}
