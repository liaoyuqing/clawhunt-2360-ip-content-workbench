import { Button } from 'tdesign-react';
import { useNavigate } from 'react-router-dom';

export default function ProjectListPage() {
  const navigate = useNavigate();
  return (
    <div className="page-shell">
      <header className="page-header">
        <div className="page-header__main">
          <div className="page-header__crumb">个人 IP 内容助手</div>
          <h1 className="page-header__title">内容项目</h1>
        </div>
      </header>
      <main className="page-body">
        <div className="panel" data-testid="project-list">
          <p className="panel__desc">
            项目列表由其他工单实现（本单只交付新建页）。此页仅用于验证「离开未完成上传的页面」的站内拦截。
          </p>
          <Button theme="primary" onClick={() => navigate('/workbench/ip/projects/new')} data-testid="btn-create-project">
            新建内容项目
          </Button>
        </div>
      </main>
    </div>
  );
}
