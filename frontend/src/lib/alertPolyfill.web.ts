import { Alert, AlertButton } from 'react-native';

/** react-native-web'de Alert.alert hiçbir şey yapmaz; aynı pencereyi tarayıcıda çizer. */
Alert.alert = (title: string, message?: string, buttons?: AlertButton[]) => {
  const dialog = document.createElement('dialog');
  dialog.style.cssText =
    'border:0;border-radius:14px;padding:20px;width:min(340px,86vw);font:15px system-ui,sans-serif;color:#222';
  const text = (tag: string, value: string, css: string) => {
    const node = document.createElement(tag);
    node.textContent = value;
    node.style.cssText = css;
    dialog.append(node);
    return node;
  };
  text('h2', title, 'margin:0 0 8px;font-size:17px');
  if (message) text('p', message, 'margin:0 0 16px;line-height:1.4;white-space:pre-line');

  const list: AlertButton[] = buttons?.length ? buttons : [{ text: 'Tamam' }];
  for (const button of list) {
    const color = button.style === 'cancel' ? '#666' : button.style === 'destructive' ? '#b3261e' : '#de3226';
    const node = text(
      'button',
      button.text ?? 'Tamam',
      `display:block;width:100%;margin-top:8px;padding:11px;border:1px solid #e2e2e2;border-radius:10px;background:#fff;font:inherit;font-weight:600;cursor:pointer;color:${color}`,
    );
    node.addEventListener('click', () => {
      dialog.close();
      button.onPress?.();
    });
  }
  dialog.addEventListener('cancel', () => list.find((b) => b.style === 'cancel')?.onPress?.());
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
};
