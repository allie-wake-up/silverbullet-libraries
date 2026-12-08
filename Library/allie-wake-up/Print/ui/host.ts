import { system } from "@silverbulletmd/silverbullet/syscalls";

// Closes the Print modal and returns focus to the editor, as SilverBullet's
// own modals do on Escape. The worker's closePrint does it: see there.
export async function dismiss(
  host: Pick<typeof system, "invokeFunction"> = system,
): Promise<void> {
  await host.invokeFunction("print.closePrint");
}
