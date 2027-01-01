type ActionFeedbackProps = {
  loading?: boolean;
  loadingText?: string;
  success?: string;
  error?: string;
};

export function ActionFeedback({ loading, loadingText, success, error }: ActionFeedbackProps) {
  if (!loading && !success && !error) return null;
  return (
    <div aria-live="polite">
      {loading && (
        <div className="rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm font-medium text-cyan-800">
          {loadingText || "Processing..."}
        </div>
      )}
      {!loading && success && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          {success}
        </div>
      )}
      {!loading && error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
    </div>
  );
}
