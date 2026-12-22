export function TimelineBanner({
  image,
  text = 'Hello!',
}: {
  image?: string;
  text?: string;
}) {
  return (
    <div className="bg-primary flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
      {/* Only a photo someone chose: the strip above already names the person,
          and an empty silhouette added nothing to that. */}
      {image ? (
        <img
          alt="profile"
          className="h-9 w-9 shrink-0 rounded-full border-2 border-white object-cover md:hidden"
          src={image}
        />
      ) : null}
      {/* h1 so the default landing route exposes a page title, matching
          GenericBanner on every other tab. */}
      <h1 className="min-w-0 text-xl font-bold text-white sm:text-2xl">
        {text}
      </h1>
    </div>
  );
}
