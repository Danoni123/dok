import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { usePageTitle } from '../components/ui';

export function NotFoundPage() {
  usePageTitle('Страница не найдена');
  return (
    <div className="container page not-found-page">
      <div className="not-found-card">
        <span className="not-found-code">404</span>
        <h1>Страница не найдена</h1>
        <p>
          Возможно, ссылка устарела или в адресе допущена опечатка. Начните с каталога документов или выберите шаблон —
          всё самое нужное на главной.
        </p>
        <div className="btn-row">
          <Link to="/" className="btn btn-primary">
            <ArrowLeft size={16} /> На главную
          </Link>
          <Link to="/catalog" className="btn btn-secondary">
            <Compass size={16} /> В каталог документов
          </Link>
        </div>
      </div>
    </div>
  );
}
