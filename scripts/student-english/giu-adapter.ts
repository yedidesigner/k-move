import { applyEvent, freshState } from "@/lib/learning";
import { units } from "@/lib/content";

// Run the original event reducer against the latest snapshot. The database
// atomically records the event ID and revision, including on a network retry.
export async function giuRequest(_url: string, options: RequestInit = {}) {
  const bridge = (window as any).kmoveStudent;
  const event = options.method === "POST" ? JSON.parse(String(options.body)) : null;
  for (let attempt = 0; attempt < 4; attempt++) {
    const snapshot = await bridge.read();
    const state = snapshot.state ?? freshState();
    if (!event) return Response.json({ state, revision: snapshot.revision });
    const next = applyEvent(state, event, units, event.at ?? Date.now()).state;
    const saved = await bridge.save(next, snapshot.revision, event.id);
    if (!saved.conflict) return Response.json(saved);
  }
  return Response.json(
    { error: "다른 기기의 기록을 반영하는 중입니다. 다시 시도해 주세요." },
    { status: 409 },
  );
}
