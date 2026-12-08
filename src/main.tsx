import ReactDOM from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import 'tdesign-react/es/style/index.css';
import './styles/app.css';
import { router } from './app/router';
import { installMockServer } from './api/mock/installMock';

// 接口先用 mock：默认开启，生产构建用 VITE_USE_MOCK=false 关闭。
if (import.meta.env.VITE_USE_MOCK !== 'false') {
  installMockServer();
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(<RouterProvider router={router} />);
