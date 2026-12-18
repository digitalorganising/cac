"use client";

import ReactJsonView from "react18-json-view";
import "react18-json-view/src/style.css";

const JsonView: React.FC<{ data: object }> = ({ data }) => {
  return <ReactJsonView src={data} collapsed={({ depth }) => depth === 1} />;
};

export default JsonView;
