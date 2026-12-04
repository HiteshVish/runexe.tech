import Image from "next/image";

type CoverImageProps = {
  src: string;
  alt: string;
  sizes: string;
  priority?: boolean;
};

export default function CoverImage({ src, alt, sizes, priority = false }: CoverImageProps) {
  // Runtime covers (uploaded media and data URLs) are not files in public/,
  // so the image optimizer cannot resize them.
  if (!src.startsWith("/assets/")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        width={1376}
        height={768}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        fetchPriority={priority ? "high" : "auto"}
      />
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={1376}
      height={768}
      sizes={sizes}
      priority={priority}
      quality={80}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
    />
  );
}
