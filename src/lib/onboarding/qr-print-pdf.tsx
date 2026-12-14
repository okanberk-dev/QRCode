/* eslint-disable jsx-a11y/alt-text */
// A5 print sheet of a QR card: one page, the premium QR PNG centred, no text
// (the PNG already carries the business name and the address line), so no
// font has to be fetched or embedded. Used by the first-QR e-mail and the
// panel's "PDF indir" (GET /api/restaurants/[id]/qr/pdf).

import { Document, Image, Page, StyleSheet, View, renderToBuffer } from '@react-pdf/renderer';

const styles = StyleSheet.create({
  page: { backgroundColor: '#FFFFFF', padding: 28, justifyContent: 'center', alignItems: 'center' },
  frame: { width: '100%', alignItems: 'center' },
  image: { width: '100%' },
});

export async function renderQrPrintPdf(png: Buffer, title: string): Promise<Buffer> {
  const doc = (
    <Document title={title} author="Buaze" creator="Buaze" producer="Buaze">
      <Page size="A5" style={styles.page}>
        <View style={styles.frame}>
          <Image src={{ data: png, format: 'png' }} style={styles.image} />
        </View>
      </Page>
    </Document>
  );
  return renderToBuffer(doc);
}
