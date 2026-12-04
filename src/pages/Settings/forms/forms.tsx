import { Navigate, Outlet, useOutlet } from "react-router-dom";

export const Forms = () => {
  const outlet = useOutlet();
  if (!outlet) return <Navigate to="list" replace />;
  return <Outlet />;
};
