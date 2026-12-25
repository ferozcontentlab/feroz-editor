"""Responde las consultas que el editor le hace a ffprobe, para no tener que instalar ffprobe aparte.
Usa PyAV, que ya viene con faster-whisper. Solo entiende las 4 consultas que hace el editor."""
import json
import sys

import av


def main(args):
    video, pedido = args[-1], " ".join(args[:-1])
    with av.open(video) as c:
        dur = c.duration / av.time_base if c.duration else 0.0
        if "a:0" in pedido:
            print("audio" if c.streams.audio else "")
        elif "-of csv" in pedido:
            print(f"{dur:.6f}")
        else:
            v = c.streams.video[0]
            r = v.base_rate or v.average_rate
            s = {"width": v.width, "height": v.height, "r_frame_rate": f"{r.numerator}/{r.denominator}" if r else "0/1"}
            giro = getattr(next(c.decode(v), None), "rotation", 0)
            if giro:
                s["side_data_list"] = [{"rotation": giro}]
            print(json.dumps({"streams": [s], "format": {"duration": f"{dur:.6f}"}}))


if __name__ == "__main__":
    main(sys.argv[1:])
