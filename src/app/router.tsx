import { createBrowserRouter, Navigate } from 'react-router-dom';
import NewContentProjectPage from '../pages/NewContentProjectPage';
import ProjectListPage from '../pages/ProjectListPage';

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/workbench/ip/projects/new" replace /> },
  { path: '/workbench/ip/projects', element: <ProjectListPage /> },
  { path: '/workbench/ip/projects/new', element: <NewContentProjectPage /> },
]);
