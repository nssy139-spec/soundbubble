// 마이크 소리를 그대로 메인 화면 코드로 넘겨주는 오디오 워클릿 (가공 없음)
class SBCapture extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('sb-capture', SBCapture);
