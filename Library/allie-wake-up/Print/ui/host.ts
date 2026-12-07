import { editor } from "@silverbulletmd/silverbullet/syscalls";

// Closes the Print modal.
export async function dismiss(): Promise<void> {
  await editor.hidePanel("modal");
}
