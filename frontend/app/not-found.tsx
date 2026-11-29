import ErrorScreen from "@/components/ErrorScreen";

export default function NotFound() {
  return (
    <ErrorScreen
      code="404"
      title="Page not found"
      message="This page doesn't exist or has moved. If you were reporting an accident, start again from home."
    />
  );
}
