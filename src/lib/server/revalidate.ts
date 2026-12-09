import "server-only"

import { revalidatePath } from "next/cache"

/** Refresh every cached public page after an admin change. */
export function revalidatePublic() {
  revalidatePath("/", "layout")
}
