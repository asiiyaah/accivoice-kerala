import ErrorScreen from "@/components/ErrorScreen";

export default function AreaNotFound() {
  return (
    <ErrorScreen
      tone="dark"
      code="404"
      title="Page not found"
      message="This page doesn't exist in the console."
      home={{ href: "/control", label: "Back to control room" }}
    />
  );
}
