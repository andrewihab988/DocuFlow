function SkeletonLine({ width = '100%' }: { width?: string }) {
  return (
    <div className="skeleton-line" style={{ width }} />
  )
}

export function SkeletonLoader() {
  return (
    <div className="skeleton-loader" aria-busy="true" aria-label="Generating documentation">
      <div className="skeleton-header">
        <SkeletonLine width="40%" />
        <SkeletonLine width="25%" />
      </div>

      <div className="skeleton-section">
        <SkeletonLine width="30%" />
        <SkeletonLine />
        <SkeletonLine />
        <SkeletonLine width="85%" />
      </div>

      <div className="skeleton-section">
        <SkeletonLine width="35%" />
        <SkeletonLine />
        <SkeletonLine width="90%" />
        <SkeletonLine width="70%" />
      </div>

      <div className="skeleton-diagram">
        <SkeletonLine width="50%" />
        <div className="skeleton-diagram-box" />
      </div>

      <div className="skeleton-section">
        <SkeletonLine width="28%" />
        <SkeletonLine />
        <SkeletonLine width="80%" />
        <SkeletonLine />
        <SkeletonLine width="60%" />
      </div>
    </div>
  )
}
