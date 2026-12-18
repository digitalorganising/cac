"use client";

import dynamic from "next/dynamic";

const JsonViewDynamic = dynamic(() => import("./JsonView"), {
  ssr: false,
});

export default function DebugView({ data }: { data: object }) {
  return (
    <div className="p-3">
      <JsonViewDynamic data={data} />
    </div>
  );
}
