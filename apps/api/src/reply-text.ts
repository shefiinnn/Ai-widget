const openingTag = "<tool_call>";
const closingTag = "</tool_call>";

// Hold a possible tag prefix until the next chunk resolves it.
export function createReplyTextFilter() {
  let pending = "";
  let insideToolCall = false;

  return (chunk: string, final = false): string => {
    pending += chunk;
    let visible = "";

    while (pending.length) {
      const tag = insideToolCall ? closingTag : openingTag;
      const lower = pending.toLowerCase();
      const index = lower.indexOf(tag);
      if (index !== -1) {
        if (!insideToolCall) visible += pending.slice(0, index);
        pending = pending.slice(index + tag.length);
        insideToolCall = !insideToolCall;
        continue;
      }

      let keep = Math.min(pending.length, tag.length - 1);
      while (keep > 0 && !lower.endsWith(tag.slice(0, keep))) keep--;
      const ready = pending.length - keep;
      if (!insideToolCall) visible += pending.slice(0, ready);
      pending = final ? "" : pending.slice(ready);
      break;
    }

    return visible;
  };
}

export function cleanReplyText(text: string) {
  return createReplyTextFilter()(text, true).trim();
}
