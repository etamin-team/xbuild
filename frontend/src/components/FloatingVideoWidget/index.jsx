import { useRef, useState } from "react";

export default function FloatingVideoWidget() {
    const [open, setOpen] = useState(false);
    // Keep the widget's mode stable for the lifetime of the page. POS browsers
    // resize their visual viewport when the on-screen keyboard/browser chrome
    // appears; switching the widget between two geometries during that resize
    // makes it visibly jump.
    const [isMobile] = useState(() => window.innerWidth < 1280);
    const videoRef = useRef(null);

    const openVideo = () => {
        setOpen(true);

        setTimeout(() => {
            if (videoRef.current) {
                videoRef.current.pause();
                videoRef.current.currentTime = 0;
                videoRef.current.muted = false;
                videoRef.current.controls = true;
                videoRef.current.play().catch(() => { });
            }
        }, 300);
    };

    const closeVideo = () => {
        if (videoRef.current) {
            videoRef.current.pause();
            videoRef.current.currentTime = 0;
            videoRef.current.muted = true;
            videoRef.current.controls = false;
            videoRef.current.play().catch(() => { });
        }
        setOpen(false);
    };

    return (
        <>
            <div
                onClick={closeVideo}
                className={`fixed inset-0 z-40 transition-all duration-500 ${open
                        ? "bg-black/40 backdrop-blur-md opacity-100"
                        : "opacity-0 pointer-events-none"
                    }`}
            />

            <div
                onClick={!open ? openVideo : undefined}
                className={`
          fixed z-50 overflow-hidden
          transition-all duration-700 ease-[cubic-bezier(0.19,1,0.22,1)]
          ${isMobile ? "top-4 right-4" : "bottom-4 left-4"}
          ${!open ? "cursor-pointer hover:scale-[1.05]" : ""}
        `}
                style={{
                    width: open
                        ? (isMobile ? "220px" : "380px")
                        : (isMobile ? "90px" : "150px"),
                    height: open
                        ? (isMobile ? "360px" : "640px")
                        : (isMobile ? "155px" : "260px"),
                    borderRadius: "28px",
                    transformOrigin: isMobile ? "top right" : "bottom left",
                    border: !open ? "3px solid rgba(255,255,255,0.6)" : "none",
                }}
            >
                <video
                    ref={videoRef}
                    autoPlay
                    loop={!open}
                    muted={!open}
                    playsInline
                    className="w-full h-full object-cover"
                >
                    <source src="https://vcdn.getreview.dev/getreview-videos/videos/mnsI76nOycEwlOXK/transcoded/vertical/720/mp4/k9R2IcfZP9ZirGIy/preview.mp4" />
                </video>

                {open && (
                    <button
                        onClick={closeVideo}
                        className="absolute top-4 right-4 w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                        ✕
                    </button>
                )}

                {!open && (
                    <div className="absolute bottom-2 right-2 bg-black/60 text-white text-xs px-2 py-1 rounded-full">
                        ▶
                    </div>
                )}

                {open && (
                    <div className="absolute bottom-6 w-full flex justify-center">
                        <button className="bg-red-500 text-white px-6 py-3 rounded-full shadow-lg hover:scale-105 transition">
                            Bepul konsultatsiya olish
                        </button>
                    </div>
                )}
            </div>
        </>
    );
}
