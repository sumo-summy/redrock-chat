import { Icon } from "../../components/common/Icon";
import { SearchField } from "../../components/common/SearchField";

export function DocumentsView({
  documents,
  selectedDocument,
  query,
  onQueryChange,
  onSelectDocument,
  onBack,
}) {
  if (selectedDocument)
    return <DocumentDetail document={selectedDocument} onBack={onBack} />;

  return (
    <main className="document-page">
      <header className="page-heading">
        <div>
          <h1>文档</h1>
          <p>查看你有权限访问的工作站文档</p>
        </div>
        <SearchField
          className="doc-search"
          value={query}
          onChange={onQueryChange}
          placeholder="搜索文档名称"
        />
      </header>
      <section className="doc-card">
        <div className="doc-table-head">
          <span>文档名称</span>
          <span>创建人</span>
          <span>最近更新</span>
          <span />
        </div>
        {documents.map((document) => (
          <button
            className="doc-row"
            key={document.id}
            onClick={() => onSelectDocument(document)}
          >
            <span className={`doc-type ${document.icon}`}>
              <Icon name={document.icon} size={20} />
            </span>
            <span className="doc-title">
              <strong>{document.title}</strong>
              <em>{document.category}</em>
            </span>
            <span>{document.creator}</span>
            <time>{document.updated}</time>
            <Icon name="arrow" size={17} />
          </button>
        ))}
        <footer>共 {documents.length} 篇文档 · 权限由文档系统同步</footer>
      </section>
    </main>
  );
}

function DocumentDetail({ document, onBack }) {
  return (
    <div className="doc-detail-page">
      <button className="back-button" onClick={onBack}>
        ← 返回文档列表
      </button>
      <article className="doc-article">
        <div className="article-icon">
          <Icon name={document.icon} size={26} />
        </div>
        <h1>{document.title}</h1>
        <div className="article-meta">
          <span>创建人 {document.creator}</span>
          <span>更新于 {document.updated}</span>
          <span>{document.category}</span>
        </div>
        {document.content.map((text, index) =>
          index % 2 === 0 ? (
            <h2 key={text}>{text}</h2>
          ) : (
            <p key={text}>{text}</p>
          ),
        )}
      </article>
    </div>
  );
}
