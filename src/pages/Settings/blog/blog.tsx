import { Navigate, Outlet, useOutlet } from "react-router-dom";

export const Blog = () => {
  const outlet = useOutlet();
  if (!outlet) return <Navigate to="whats-new" replace />;
  return <Outlet />;
};
