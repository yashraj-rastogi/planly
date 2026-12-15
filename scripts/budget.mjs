import {readFileSync} from "node:fs";
import {brotliCompressSync,constants} from "node:zlib";
for (const page of ["index","privacy","terms"]){
 const html=readFileSync(".next/server/app/"+page+".html","utf8");
 const assets=new Set();
 for(const [tag,url] of html.matchAll(/<script[^>]* src="(\/_next\/static\/[^"]+\.js)[^"]*"[^>]*>/g)){
 if(!/nomodule/i.test(tag))assets.add(url);
 }
 if(!assets.size)throw Error("Missing script tags for "+page);
 let bytes=0;
 for(const url of assets)bytes+=brotliCompressSync(readFileSync(".next/"+url.slice(7)),{params:{[constants.BROTLI_PARAM_QUALITY]:5}}).length;
 console.log(page,bytes,"initial JS bytes at Brotli quality 5");
 if(bytes>150000)process.exitCode=1;
}
