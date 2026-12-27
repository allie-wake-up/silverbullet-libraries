import { HELP } from "../keys.ts";

export function Help({ onBack }: { onBack(): void }) {
  return (
    <div class="files-list files-help">
      <table>
        <tbody>
          {HELP.map(([keys, what]) => (
            <tr key={keys}>
              <td class="files-keys">{keys}</td>
              <td>{what}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p class="files-hint">
        Press any key to{" "}
        <button class="files-button" onClick={onBack}>
          go back
        </button>
      </p>
    </div>
  );
}
