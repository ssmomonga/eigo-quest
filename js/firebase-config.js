/**
 * Eigo Quest — Firebase Web アプリ公開設定
 *
 * ※ここはブラウザ側公開用のプロジェクト識別情報です（秘密鍵ではありません）。
 *   データの保護は Firestore セキュリティルール（firestore.rules）と
 *   Firebase Authentication の承認済みドメイン設定によって担保されます。
 *   トラッキング用アナリティクス（measurementId）は使用しません。
 */
(function (global) {
  'use strict';

  global.EIGO_FIREBASE_CONFIG = {
    apiKey: 'AIzaSyCjIjsI3qnDsHS6LaQlGzNGRUURX5ulZD8',
    authDomain: 'eigo-quest-a504f.firebaseapp.com',
    projectId: 'eigo-quest-a504f',
    storageBucket: 'eigo-quest-a504f.firebasestorage.app',
    messagingSenderId: '700696860413',
    appId: '1:700696860413:web:a2ebc22c1aefc8c6d15094',
  };
})(window);
